/*
  interest, the free experimental editor for OpenStreetMap
  Copyright (C) 2026 ivy lopez

  This program is free software: you can redistribute it and/or modify
  it under the terms of the GNU General Public License as published by
  the Free Software Foundation, either version 3 of the License, or
  (at your option) any later version.

  This program is distributed in the hope that it will be useful,
  but WITHOUT ANY WARRANTY; without even the implied warranty of
  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
  GNU General Public License for more details.

  You should have received a copy of the GNU General Public License
  along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

// data.js - all hardcoded data: imagery sources, presets, tag descriptions, field defs, categories
// this file is big for a reason

const SRC = {
  osm: {
    n: "openstreetmap standard",
    u: C.tiles,
    a: "© OpenStreetMap contributors",
    cors: 1,
  },
  esri: {
    n: "esri world imagery",
    u: "https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    a: "imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community",
    cors: 1,
  },
  clarity: {
    n: "esri world imagery (clarity) beta",
    u: "https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    a: "imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community",
    cors: 1,
  },
  custom: {
    n: "custom tms",
    u: localStorage.getItem("cu") || "",
    a: "custom imagery",
    cors: 0,
  },
  none: { n: "none (vectors only)", a: "" },
};

const IMG = {
  esri: "Esri World Imagery",
  clarity: "Esri World Imagery (Clarity) Beta",
  osm: "OpenStreetMap Carto (Standard)",
  get custom() {
    try {
      return (
        "Custom (" + new URL(SRC.custom.u.replace(/\{[^}]*\}/g, "0")).host + ")"
      );
    } catch (e) {
      return "";
    }
  },
};

// WHAT the FUCK is THIS
const PD = `
## Roads
Motorway|highway=motorway|l|freeway interstate expressway
Motorway ramp|highway=motorway_link|l|slip road exit on-ramp
Trunk road|highway=trunk|l|expressway
Primary road|highway=primary|l|main road arterial
Secondary road|highway=secondary|l|
Tertiary road|highway=tertiary|l|collector
Minor road (unclassified)|highway=unclassified|l|rural lane
Residential street|highway=residential|l|street neighbourhood
Living street|highway=living_street|l|woonerf shared space
Service road|highway=service|l|
Driveway|highway=service,service=driveway|l|
Parking aisle|highway=service,service=parking_aisle|l|
Alley|highway=service,service=alley|l|laneway back lane
Farm or forest track|highway=track|l|dirt road fire road
Pedestrian street|highway=pedestrian|l|promenade mall
Roundabout|junction=roundabout|l|traffic circle
Road under construction|highway=construction|l|
## Paths
Footway|highway=footway|l|path walkway
Sidewalk|highway=footway,footway=sidewalk|l|pavement
Crosswalk (line)|highway=footway,footway=crossing|l|zebra
Hiking trail|highway=path|l|trail singletrack
Cycleway|highway=cycleway|l|bike path
Shared foot and bike path|highway=path,foot=designated,bicycle=designated|l|multi-use trail
Bridleway|highway=bridleway|l|horse
Steps|highway=steps|l|stairs
Indoor corridor|highway=corridor|l|hallway
Pedestrian plaza|highway=pedestrian,area=yes|a|square
## Road features
Marked crosswalk|highway=crossing,crossing=marked|v|zebra pedestrian crossing
Unmarked crossing|highway=crossing,crossing=unmarked|v|
Signalled crosswalk|highway=crossing,crossing=traffic_signals|v|pedestrian lights
Crossing (generic)|highway=crossing|v|
Traffic signals|highway=traffic_signals|v|traffic light stoplight
Stop sign|highway=stop|v|
Yield sign|highway=give_way|v|
Mini roundabout|highway=mini_roundabout|v|
Turning circle|highway=turning_circle|v|cul-de-sac
Motorway exit|highway=motorway_junction|v|
Speed bump|traffic_calming=bump|v|
Speed table|traffic_calming=table|v|
Street lamp|highway=street_lamp|pv|light pole
Bus stop|highway=bus_stop,public_transport=platform,bus=yes|pv|transit
Kerb|barrier=kerb|v|curb
Lowered kerb|barrier=kerb,kerb=lowered|v|curb ramp wheelchair
Tactile paving|tactile_paving=yes|v|
Elevator|highway=elevator|pv|lift
Rest area|highway=rest_area|pa|
Highway services|highway=services|pa|
## Transport
Railway station|railway=station|pa|train
Railway halt|railway=halt|p|
Railway line|railway=rail|l|train tracks
Light rail|railway=light_rail|l|
Tram line|railway=tram|l|streetcar
Subway line|railway=subway|l|metro underground
Abandoned railway|railway=abandoned|l|
Level crossing|railway=level_crossing|v|
Tram stop|railway=tram_stop|pv|
Subway entrance|railway=subway_entrance|p|metro
Bus station|amenity=bus_station|pa|
Taxi stand|amenity=taxi|pa|
Ferry terminal|amenity=ferry_terminal|pa|
Ferry route|route=ferry|l|
Airport|aeroway=aerodrome|pa|airfield
Runway|aeroway=runway|l|
Taxiway|aeroway=taxiway|l|
Helipad|aeroway=helipad|pa|
Parking lot|amenity=parking|pa|car park
Parking space|amenity=parking_space|pa|stall
Bicycle parking|amenity=bicycle_parking|pva|bike rack
Bicycle rental|amenity=bicycle_rental|pa|bike share
EV charging station|amenity=charging_station|pa|electric vehicle
Fuel station|amenity=fuel|pa|gas petrol
Car wash|amenity=car_wash|pa|
Car rental|amenity=car_rental|pa|
## Buildings
Building|building=yes|a|
House|building=house|a|
Detached house|building=detached|a|
Semi-detached house|building=semidetached_house|a|
Row houses|building=terrace|a|townhouse terraced
Apartment building|building=apartments|a|flats condo
Residential building|building=residential|a|
Garage|building=garage|a|
Garages (row)|building=garages|a|
Carport|building=carport|a|
Shed|building=shed|a|
Hut or cabin|building=cabin|a|
Barn|building=barn|a|farm
Greenhouse|building=greenhouse|a|
Commercial building|building=commercial|a|
Retail building|building=retail|a|
Office building|building=office|a|
Industrial building|building=industrial|a|factory
Warehouse|building=warehouse|a|
School building|building=school|a|
Church building|building=church|a|
Roof or canopy|building=roof|a|pavilion shelter
Building under construction|building=construction|a|
Entrance|entrance=yes|v|door
Main entrance|entrance=main|v|
Garage entrance|entrance=garage|v|
Emergency exit|entrance=emergency|v|fire exit
## Food and drink
Restaurant|amenity=restaurant|pa|dining
Fast food|amenity=fast_food|pa|takeaway
Cafe|amenity=cafe|pa|coffee
Pub|amenity=pub|pa|
Bar|amenity=bar|pa|cocktail
Beer garden|amenity=biergarten|pa|
Ice cream shop|amenity=ice_cream|pa|gelato
Food court|amenity=food_court|pa|
Nightclub|amenity=nightclub|pa|disco
Pizza restaurant|amenity=restaurant,cuisine=pizza|pa|
Burger place|amenity=fast_food,cuisine=burger|pa|
Coffee shop|amenity=cafe,cuisine=coffee_shop|pa|
Sushi restaurant|amenity=restaurant,cuisine=sushi|pa|
Chinese restaurant|amenity=restaurant,cuisine=chinese|pa|
Drinking water|amenity=drinking_water|p|fountain tap
## Shops
Supermarket|shop=supermarket|pa|grocery
Convenience store|shop=convenience|pa|corner store
Greengrocer|shop=greengrocer|pa|produce
Bakery|shop=bakery|pa|
Butcher|shop=butcher|pa|
Alcohol shop|shop=alcohol|pa|liquor
Kiosk|shop=kiosk|pa|
Department store|shop=department_store|pa|
Shopping mall|shop=mall|pa|
Clothes shop|shop=clothes|pa|
Shoe shop|shop=shoes|pa|
Jewelry shop|shop=jewelry|pa|
Hardware store|shop=hardware|pa|
Home improvement store|shop=doityourself|pa|diy
Furniture shop|shop=furniture|pa|
Electronics shop|shop=electronics|pa|
Mobile phone shop|shop=mobile_phone|pa|
Computer shop|shop=computer|pa|
Bookstore|shop=books|pa|
Stationery shop|shop=stationery|pa|
Toy shop|shop=toys|pa|
Gift shop|shop=gift|pa|
Florist|shop=florist|pa|
Pet shop|shop=pet|pa|
Sports shop|shop=sports|pa|
Bicycle shop|shop=bicycle|pa|
Car dealer|shop=car|pa|
Car repair|shop=car_repair|pa|garage mechanic
Car parts shop|shop=car_parts|pa|
Hairdresser|shop=hairdresser|pa|barber salon
Beauty salon|shop=beauty|pa|
Laundry|shop=laundry|pa|laundromat
Dry cleaner|shop=dry_cleaning|pa|
Optician|shop=optician|pa|glasses
Drugstore|shop=chemist|pa|chemist
Variety store|shop=variety_store|pa|dollar
Vacant shop|shop=vacant|pa|empty
## Services
Bank|amenity=bank|pa|
ATM|amenity=atm|pv|cash machine
Post office|amenity=post_office|pa|
Post box|amenity=post_box|p|mailbox letter
Library|amenity=library|pa|
Town hall|amenity=townhall|pa|city hall
Police station|amenity=police|pa|
Fire station|amenity=fire_station|pa|
Courthouse|amenity=courthouse|pa|
Community centre|amenity=community_centre|pa|
Place of worship|amenity=place_of_worship|pa|
Christian church|amenity=place_of_worship,religion=christian|pa|
Mosque|amenity=place_of_worship,religion=muslim|pa|
Synagogue|amenity=place_of_worship,religion=jewish|pa|
Hindu temple|amenity=place_of_worship,religion=hindu|pa|
Buddhist temple|amenity=place_of_worship,religion=buddhist|pa|
Public toilets|amenity=toilets|pa|restroom washroom
Recycling|amenity=recycling|pa|
Vending machine|amenity=vending_machine|p|
Public telephone|amenity=telephone|p|payphone
Social facility|amenity=social_facility|pa|
Childcare|amenity=childcare|pa|daycare
Marketplace|amenity=marketplace|pa|farmers market
Coworking space|amenity=coworking_space|pa|
Clock|amenity=clock|p|
Fountain|amenity=fountain|pa|
Cinema|amenity=cinema|pa|movie
Theatre|amenity=theatre|pa|
Arts centre|amenity=arts_centre|pa|
## Health and safety
Hospital|amenity=hospital|pa|
Clinic|amenity=clinic|pa|
Doctor's office|amenity=doctors|pa|gp
Dentist|amenity=dentist|pa|
Pharmacy|amenity=pharmacy|pa|drugstore
Veterinarian|amenity=veterinary|pa|vet
Nursing home|amenity=nursing_home|pa|
Defibrillator|emergency=defibrillator|p|aed
Fire hydrant|emergency=fire_hydrant|p|
Ambulance station|emergency=ambulance_station|pa|
Emergency phone|emergency=phone|p|
## Education
School|amenity=school|pa|
Kindergarten|amenity=kindergarten|pa|preschool
University|amenity=university|pa|
College|amenity=college|pa|
Driving school|amenity=driving_school|pa|
Music school|amenity=music_school|pa|
Language school|amenity=language_school|pa|
## Leisure and sport
Park|leisure=park|a|
Playground|leisure=playground|pa|
Garden|leisure=garden|a|
Dog park|leisure=dog_park|a|
Sports pitch|leisure=pitch|a|field
Soccer pitch|leisure=pitch,sport=soccer|a|football
Basketball court|leisure=pitch,sport=basketball|a|
Tennis court|leisure=pitch,sport=tennis|a|
Baseball diamond|leisure=pitch,sport=baseball|a|
Skate park|leisure=pitch,sport=skateboard|a|
Swimming pool|leisure=swimming_pool|a|
Sports centre|leisure=sports_centre|a|
Gym / fitness centre|leisure=fitness_centre|pa|
Stadium|leisure=stadium|a|
Running track|leisure=track|la|
Golf course|leisure=golf_course|a|
Picnic table|leisure=picnic_table|p|
Fire pit|leisure=firepit|p|
Barbecue|amenity=bbq|p|grill
Recreation ground|landuse=recreation_ground|a|
Nature reserve|leisure=nature_reserve|a|
Marina|leisure=marina|a|
Slipway|leisure=slipway|l|boat ramp
## Nature and land
Tree|natural=tree|p|
Tree row|natural=tree_row|l|
Wood|natural=wood|a|forest
Scrub|natural=scrub|a|bush
Grassland|natural=grassland|a|
Heath|natural=heath|a|
Wetland|natural=wetland|a|marsh swamp
Beach|natural=beach|a|
Sand|natural=sand|a|
Bare rock|natural=bare_rock|a|
Cliff|natural=cliff|l|
Peak|natural=peak|p|summit mountain
Spring|natural=spring|p|
Cave entrance|natural=cave_entrance|p|
Grass (landuse)|landuse=grass|a|lawn
Meadow|landuse=meadow|a|
Managed forest|landuse=forest|a|
Farmland|landuse=farmland|a|field crop
Orchard|landuse=orchard|a|
Vineyard|landuse=vineyard|a|
Residential area|landuse=residential|a|
Commercial area|landuse=commercial|a|
Retail area|landuse=retail|a|
Industrial area|landuse=industrial|a|
Farmyard|landuse=farmyard|a|
Cemetery|landuse=cemetery|a|graveyard
Allotment gardens|landuse=allotments|a|community garden
Construction site|landuse=construction|a|
Brownfield|landuse=brownfield|a|
Quarry|landuse=quarry|a|
Landfill|landuse=landfill|a|
Religious grounds|landuse=religious|a|
## Water
Lake|natural=water,water=lake|a|
Pond|natural=water,water=pond|a|
Reservoir|natural=water,water=reservoir|a|
River (area)|natural=water,water=river|a|riverbank
Water (generic)|natural=water|a|
River|waterway=river|l|
Stream|waterway=stream|l|creek brook
Canal|waterway=canal|l|
Drain|waterway=drain|l|
Ditch|waterway=ditch|l|
Dam|waterway=dam|la|
Weir|waterway=weir|lv|
Waterfall|waterway=waterfall|p|
Coastline|natural=coastline|l|shore
Pier|man_made=pier|la|dock jetty
Water tower|man_made=water_tower|pa|
Water tap|man_made=water_tap|p|
Storage tank|man_made=storage_tank|pa|
## Street furniture
Bench|amenity=bench|pv|seat
Waste basket|amenity=waste_basket|pv|trash bin garbage
Shelter|amenity=shelter|pa|bus shelter
Bollard|barrier=bollard|v|
Information board|tourism=information,information=board|p|sign
Map board|tourism=information,information=map|p|
Guidepost|tourism=information,information=guidepost|p|
Flagpole|man_made=flagpole|p|
Statue|tourism=artwork,artwork_type=statue|p|
Mural|tourism=artwork,artwork_type=mural|pl|graffiti
Artwork|tourism=artwork|pa|
Surveillance camera|man_made=surveillance|pv|cctv
Utility pole|power=pole|pv|
Manhole|man_made=manhole|pv|
Bicycle repair station|amenity=bicycle_repair_station|p|
## Barriers
Fence|barrier=fence|l|
Wall|barrier=wall|l|
Retaining wall|barrier=retaining_wall|l|
Hedge|barrier=hedge|l|
Guard rail|barrier=guard_rail|l|
City wall|barrier=city_wall|l|
Handrail|barrier=handrail|l|
Gate|barrier=gate|v|
Lift gate|barrier=lift_gate|v|boom barrier
Stile|barrier=stile|v|
Turnstile|barrier=turnstile|v|
Cattle grid|barrier=cattle_grid|v|
Vehicle block|barrier=block|v|
Toll booth|barrier=toll_booth|v|
## Tourism
Hotel|tourism=hotel|pa|
Hostel|tourism=hostel|pa|
Motel|tourism=motel|pa|
Guest house|tourism=guest_house|pa|bed and breakfast
Campsite|tourism=camp_site|a|
Caravan site|tourism=caravan_site|a|rv
Picnic site|tourism=picnic_site|a|
Viewpoint|tourism=viewpoint|p|lookout
Attraction|tourism=attraction|pa|
Museum|tourism=museum|pa|
Gallery|tourism=gallery|pa|
Zoo|tourism=zoo|a|
Theme park|tourism=theme_park|a|
Tourist information office|tourism=information,information=office|pa|
Alpine hut|tourism=alpine_hut|pa|
Wilderness hut|tourism=wilderness_hut|pa|
## Power and utilities
Power line|power=line|l|
Minor power line|power=minor_line|l|
Power pole|power=pole|pv|
Power tower|power=tower|pv|pylon
Substation|power=substation|pa|
Transformer|power=transformer|pv|
Solar generator|power=generator,generator:source=solar|pa|solar panel pv
Wind turbine|power=generator,generator:source=wind|p|
Pipeline|man_made=pipeline|l|
Communication mast|man_made=mast|p|cell tower antenna
Chimney|man_made=chimney|pa|
Silo|man_made=silo|pa|
Works|man_made=works|pa|factory
## History
Memorial|historic=memorial|pa|
Monument|historic=monument|pa|
Castle|historic=castle|pa|
Ruins|historic=ruins|pa|
Archaeological site|historic=archaeological_site|pa|
Wayside cross|historic=wayside_cross|p|
Wayside shrine|historic=wayside_shrine|p|
Historic building|historic=building|a|
## Places and boundaries
City|place=city|p|
Town|place=town|p|
Village|place=village|p|
Hamlet|place=hamlet|p|
Suburb|place=suburb|p|
Neighbourhood|place=neighbourhood|p|
Island|place=island|pa|
Administrative boundary|boundary=administrative|l|border
Protected area|boundary=protected_area|a|
National park|boundary=national_park|a|
## Relations
Multipolygon|type=multipolygon|r|area with holes
Boundary|type=boundary|r|
Bus route|type=route,route=bus|r|
Tram route|type=route,route=tram|r|
Bicycle route|type=route,route=bicycle|r|
Hiking route|type=route,route=hiking|r|
Turn restriction: no left turn|type=restriction,restriction=no_left_turn|r|
Turn restriction: no right turn|type=restriction,restriction=no_right_turn|r|
Turn restriction: no U-turn|type=restriction,restriction=no_u_turn|r|
Turn restriction: no straight on|type=restriction,restriction=no_straight_on|r|
Turn restriction: only straight on|type=restriction,restriction=only_straight_on|r|
Public transport stop area|type=public_transport,public_transport=stop_area|r|
Site|type=site|r|
## Add-ons
Bridge|bridge=yes,layer=1|l|
Tunnel|tunnel=yes,layer=-1|l|
One-way|oneway=yes|l|
Lit (street lighting)|lit=yes|lva|
Not lit|lit=no|l|
Surface: asphalt|surface=asphalt|la|paved
Surface: concrete|surface=concrete|la|
Surface: paving stones|surface=paving_stones|la|
Surface: gravel|surface=gravel|la|
Surface: dirt|surface=dirt|la|unpaved
Surface: grass|surface=grass|la|
Sidewalk on both sides|sidewalk=both|l|
Painted bike lane both sides|cycleway:both=lane|l|
Wheelchair accessible|wheelchair=yes|pval|
Not wheelchair accessible|wheelchair=no|pval|
Private access|access=private|pval|
Covered|covered=yes|la|
`;

const KD = `
highway|Roads, paths and other ways for travel, plus road furniture.|motorway trunk primary secondary tertiary unclassified residential service living_street pedestrian track path footway cycleway bridleway steps corridor motorway_link trunk_link primary_link secondary_link tertiary_link crossing bus_stop traffic_signals stop give_way street_lamp mini_roundabout turning_circle motorway_junction rest_area services elevator construction proposed road
name|The common name, as signed on the ground.|
alt_name|Another name it is known by. Separate several with semicolons.|
old_name|A name it used to have.|
official_name|Formal or legal name when it differs from the common name.|
short_name|Abbreviated name.|
int_name|International (usually Latin script) name.|
ref|Official reference code such as a road number.|
operator|Organisation that runs the feature.|
brand|Brand of a chain or product.|
network|Network it belongs to, like a transit or route network.|
note|Free text note for other mappers. Not shown publicly.|
fixme|Marks something that needs checking or fixing on a later visit.|
description|Free text description.|
website|Official website URL.|
phone|Phone number in international format, e.g. +1 780 555 0100.|
email|Contact email address.|
opening_hours|When it is open, e.g. Mo-Fr 09:00-17:00; Sa 10:00-14:00; PH off.|24/7 off
start_date|When it was built or opened, e.g. 1987 or 1987-05.|
wheelchair|Wheelchair access.|yes limited no designated
surface|Surface material.|asphalt concrete paving_stones sett cobblestone compacted gravel fine_gravel dirt ground grass sand wood metal unpaved paved
smoothness|How smooth the surface is to ride or roll on.|excellent good intermediate bad very_bad horrible very_horrible impassable
tracktype|Firmness of a track.|grade1 grade2 grade3 grade4 grade5
lanes|Number of traffic lanes.|1 2 3 4 5 6
maxspeed|Speed limit. km/h is assumed, otherwise add the unit e.g. 30 mph.|walk none signals
oneway|Traffic may only travel in the direction the way is drawn.|yes no -1 reversible alternating
lit|Whether it is lit at night.|yes no automatic 24/7 limited
sidewalk|Sidewalk along a road.|both left right no separate
cycleway|Bicycle infrastructure along a road.|lane track shared_lane share_busway opposite_lane no separate
cycleway:both|Bicycle infrastructure on both sides of a road.|lane track shared_lane no separate
bicycle|Whether bicycles are allowed.|yes no designated permissive dismount destination
foot|Whether pedestrians are allowed.|yes no designated permissive destination
access|General access restriction.|yes no private permissive customers destination delivery agricultural forestry
motor_vehicle|Whether motor vehicles are allowed.|yes no private destination permissive
bridge|Way is on a bridge.|yes viaduct boardwalk cantilever movable
tunnel|Way is in a tunnel.|yes culvert building_passage
layer|Vertical order of crossing ways. Bridges are 1, tunnels are -1.|-2 -1 0 1 2
level|Floor level inside a building.|-1 0 1 2 3
width|Width in metres.|
height|Height in metres.|
ele|Elevation above sea level in metres.|
incline|Slope as a percentage or up or down.|up down
junction|Special junction types.|roundabout circular jughandle
service|Kind of service road.|driveway parking_aisle alley drive-through emergency_access
footway|Kind of footway.|sidewalk crossing
traffic_calming|Speed control features.|bump hump table cushion chicane island choker rumble_strip
crossing|Type of pedestrian crossing.|marked unmarked uncontrolled traffic_signals zebra island
kerb|Kerb height or type.|raised lowered flush rolled
tactile_paving|Tactile paving for blind pedestrians.|yes no
barrier|Physical obstruction.|fence wall hedge gate lift_gate bollard kerb retaining_wall guard_rail cable_barrier ditch stile turnstile cattle_grid block chain toll_booth city_wall handrail
fence_type|Fence construction.|wood metal chain_link wire barbed_wire railing
material|Main material.|wood metal concrete stone brick plastic steel glass
building|A building and its kind.|yes house detached semidetached_house terrace apartments residential commercial retail industrial warehouse office hotel school university hospital church chapel mosque synagogue temple garage garages shed hut cabin barn farm greenhouse roof carport service construction ruins public civic government
building:levels|Number of floors above ground.|1 2 3 4 5
roof:shape|Shape of the roof.|flat gabled hipped pyramidal skillion dome round mansard
building:material|Wall material of a building.|brick concrete wood stone glass metal
entrance|An entrance or exit of a building.|yes main service emergency garage home
addr:housenumber|House number.|
addr:housename|House name.|
addr:street|Street name as signed.|
addr:unit|Unit, suite or apartment number.|
addr:city|City or town.|
addr:postcode|Postal code.|
addr:state|State.|
addr:province|Province.|
addr:country|Two letter ISO country code.|
amenity|Useful public and commercial services.|cafe restaurant fast_food pub bar biergarten ice_cream food_court drinking_water bench waste_basket toilets shelter parking bicycle_parking bicycle_rental charging_station fuel car_wash bus_station taxi bank atm post_office post_box library townhall police fire_station courthouse community_centre place_of_worship school kindergarten university college hospital clinic doctors dentist pharmacy veterinary cinema theatre arts_centre nightclub marketplace vending_machine telephone clock fountain recycling social_facility childcare
shop|A place that sells goods or services.|supermarket convenience greengrocer bakery butcher alcohol kiosk department_store mall clothes shoes jewelry hardware doityourself furniture electronics mobile_phone computer books stationery toys gift florist pet sports bicycle car car_repair car_parts hairdresser beauty laundry dry_cleaning optician chemist variety_store vacant
tourism|Places for visitors.|hotel hostel motel guest_house camp_site caravan_site picnic_site viewpoint attraction museum gallery zoo theme_park information artwork alpine_hut
leisure|Recreation places.|park playground garden dog_park pitch swimming_pool sports_centre fitness_centre stadium track golf_course picnic_table firepit nature_reserve marina slipway
natural|Natural land and water features.|tree tree_row wood scrub grassland heath wetland beach sand bare_rock cliff peak spring cave_entrance water coastline
landuse|What an area of land is used for.|grass meadow forest farmland orchard vineyard residential commercial retail industrial farmyard cemetery allotments construction brownfield quarry landfill religious recreation_ground
waterway|Linear water features.|river stream canal drain ditch dam weir waterfall
water|Kind of natural water body.|lake pond reservoir river canal basin lagoon oxbow wastewater
railway|Railway tracks and facilities.|rail light_rail tram subway narrow_gauge abandoned station halt tram_stop level_crossing subway_entrance
aeroway|Airport features.|aerodrome runway taxiway helipad apron terminal gate
power|Power infrastructure.|line minor_line pole tower substation transformer generator plant
man_made|Man-made structures.|pier tower water_tower storage_tank pipeline mast chimney silo works flagpole surveillance manhole water_tap
historic|Historic features.|memorial monument castle ruins archaeological_site wayside_cross wayside_shrine building
office|Places of work.|company government lawyer estate_agent insurance it ngo
craft|Craftsman workshops.|carpenter plumber electrician brewery shoemaker tailor
emergency|Emergency equipment.|defibrillator fire_hydrant phone ambulance_station access_point
public_transport|Public transport structures.|platform stop_position station
route|Route relations and ferry lines.|ferry bus bicycle hiking foot road train
boundary|Boundaries.|administrative protected_area national_park
admin_level|Level of an administrative boundary, 2 is a country.|2 4 6 8 10
place|Named places.|city town village hamlet suburb neighbourhood island islet locality
sport|Sport played here.|soccer basketball tennis baseball swimming golf skateboard volleyball running
cuisine|Food served. Separate several with semicolons.|pizza burger chinese sushi italian indian mexican coffee_shop kebab thai
religion|Religion of a place of worship.|christian muslim jewish hindu buddhist
denomination|Denomination of a religion.|catholic protestant orthodox sunni shia
healthcare|Healthcare facility type.|doctor dentist clinic hospital pharmacy
information|Kind of tourist information.|board map guidepost office terminal
artwork_type|Kind of artwork.|statue mural sculpture installation graffiti
capacity|How many fit or are served.|
fee|Whether a fee is charged.|yes no
payment:cash|Accepts cash.|yes no
internet_access|Internet availability.|wlan wired terminal yes no
smoking|Smoking policy.|yes no outside isolated dedicated
bench|Has a bench.|yes no
covered|Is it covered or roofed.|yes no
shelter|Has a shelter.|yes no
seasonal|Only open in some seasons.|yes no summer winter
intermittent|Only holds water part of the year.|yes no
population|Number of inhabitants.|
voltage|Voltage in volts.|
cables|Number of cables on a power line.|
generator:source|Energy source of a generator.|solar wind hydro gas coal nuclear
type|What kind of relation this is.|multipolygon boundary route restriction public_transport site associatedStreet
restriction|Kind of turn restriction.|no_left_turn no_right_turn no_u_turn no_straight_on only_straight_on only_left_turn only_right_turn
`;

const SG = `
highway: name ref surface lanes maxspeed oneway lit sidewalk cycleway smoothness width bridge tunnel layer access foot bicycle incline
amenity: opening_hours website phone wheelchair operator brand cuisine addr:housenumber addr:street addr:postcode addr:city
shop: opening_hours website phone wheelchair brand operator addr:housenumber addr:street addr:postcode addr:city
building: building:levels height addr:housenumber addr:street addr:postcode addr:city roof:shape building:material start_date
natural: ele height
landuse: access operator
leisure: access surface lit fee opening_hours operator sport
waterway: width intermittent layer
barrier: access height material fence_type
railway: operator electrified gauge service layer
tourism: website opening_hours fee wheelchair operator phone
power: voltage operator cables ref
man_made: height operator
historic: start_date
entrance: wheelchair access door
emergency: operator
`;

const PRIM = [
  "highway",
  "railway",
  "aeroway",
  "waterway",
  "building",
  "amenity",
  "shop",
  "tourism",
  "leisure",
  "natural",
  "landuse",
  "barrier",
  "power",
  "man_made",
  "historic",
  "office",
  "craft",
  "emergency",
  "public_transport",
  "entrance",
];

const DEP = {
  "amenity=gym": "leisure=fitness_centre",
  "amenity=swimming_pool": "leisure=swimming_pool",
  "amenity=kiosk": "shop=kiosk",
  "amenity=fire_hydrant": "emergency=fire_hydrant",
  "amenity=emergency_phone": "emergency=phone",
  "amenity=public_building": "building=public",
  "amenity=grave_yard": "landuse=cemetery",
  "landuse=farm": "landuse=farmland",
  "landuse=wood": "natural=wood",
  "natural=marsh": "natural=wetland,wetland=marsh",
  "power=sub_station": "power=substation",
  "barrier=wire_fence": "barrier=fence,fence_type=wire",
  "tourism=bed_and_breakfast": "tourism=guest_house",
};

const FD = `
highway|name~name~text|ref~ref~text|surface~surface~select~asphalt,concrete,paving_stones,gravel,compacted,dirt,grass,sand,unpaved,paved|lanes~lanes~number|maxspeed~max speed~text|oneway~oneway~select~yes,no,-1,reversible|lit~lit~check|sidewalk~sidewalk~select~both,left,right,no,separate|cycleway~cycleway~select~lane,track,shared_lane,no,separate|width~width m~number|smoothness~smoothness~select~excellent,good,intermediate,bad,very_bad|access~access~select~yes,no,private,permissive,customers,destination
highway=crossing|crossing~type~select~marked,unmarked,uncontrolled,traffic_signals,zebra|tactile_paving~tactile paving~check|kerb~kerb~select~raised,lowered,flush
highway=bus_stop|name~name~text|ref~ref~text|network~network~text|operator~operator~text|shelter~shelter~check|bench~bench~check
amenity|name~name~text|opening_hours~hours~text|website~website~text|phone~phone~text|operator~operator~text|wheelchair~wheelchair~select~yes,limited,no|addr:housenumber~house no~text|addr:street~street~text
amenity=bench|backrest~backrest~check|seats~seats~number|material~material~select~wood,metal,stone,concrete,plastic
amenity=parking|name~name~text|capacity~capacity~number|fee~fee~check|access~access~select~yes,no,private,customers|parking~type~select~surface,underground,multi-storey,street_side,lane|surface~surface~select~asphalt,concrete,gravel,grass,paving_stones
amenity=place_of_worship|name~name~text|religion~religion~select~christian,muslim,jewish,hindu,buddhist|denomination~denomination~text
shop|name~name~text|opening_hours~hours~text|website~website~text|phone~phone~text|brand~brand~text|operator~operator~text|wheelchair~wheelchair~select~yes,limited,no|addr:housenumber~house no~text|addr:street~street~text
building|name~name~text|building:levels~levels~number|height~height m~number|roof:shape~roof~select~flat,gabled,hipped,pyramidal,skillion,dome|building:material~wall~select~brick,concrete,wood,stone,glass,metal|addr:housenumber~house no~text|addr:street~street~text|addr:postcode~postcode~text|addr:city~city~text|start_date~built~text
natural|name~name~text|ele~elevation m~number|height~height m~number
leisure|name~name~text|access~access~select~yes,no,private,permissive,customers|surface~surface~select~grass,asphalt,gravel,sand,artificial_turf|lit~lit~check|fee~fee~check|opening_hours~hours~text|operator~operator~text|sport~sport~text
landuse|name~name~text|access~access~select~yes,no,private,permissive|operator~operator~text
waterway|name~name~text|width~width m~number|intermittent~intermittent~check|layer~layer~number
barrier|access~access~select~yes,no,private,permissive|height~height m~number|material~material~select~wood,metal,stone,concrete,brick|fence_type~fence type~select~wood,metal,chain_link,wire,barbed_wire,railing
railway|name~name~text|operator~operator~text|electrified~electrified~select~no,contact_line,rail,yes|gauge~gauge~text|service~service~select~yard,siding,spur,crossover
tourism|name~name~text|website~website~text|opening_hours~hours~text|fee~fee~check|wheelchair~wheelchair~select~yes,limited,no|operator~operator~text|phone~phone~text
power|voltage~voltage~text|operator~operator~text|ref~ref~text|cables~cables~number
man_made|name~name~text|height~height m~number|operator~operator~text
historic|name~name~text|start_date~date~text
entrance|wheelchair~wheelchair~select~yes,limited,no|access~access~select~yes,private,customers,permit|door~door~select~hinged,sliding,revolving,overhead,no
`;

const FDB = {};

(function () {
  for (const ln of FD.split("\n")) {
    const s = ln.trim();
    if (!s) continue;
    const p = s.split("|");
    FDB[p[0]] = p.slice(1).map((x) => {
      const [k, l, type, o] = x.split("~");
      return { k, l, type, o: o ? o.split(",") : [] };
    });
  }
})();

const RTX = new Set([
  "name",
  "ref",
  "note",
  "fixme",
  "description",
  "phone",
  "email",
  "website",
  "opening_hours",
  "start_date",
  "ele",
  "height",
  "width",
  "level",
  "lanes",
  "maxspeed",
  "capacity",
  "voltage",
  "cables",
  "population",
  "int_name",
  "alt_name",
  "old_name",
  "official_name",
  "short_name",
  "building:levels",
  "addr:housenumber",
  "addr:postcode",
  "addr:unit",
  "addr:housename",
]);

const PGL = {
  cafe: "c",
  restaurant: "r",
  fast_food: "f",
  pub: "p",
  bar: "b",
  ice_cream: "i",
  bank: "$",
  atm: "$",
  pharmacy: "+",
  hospital: "H",
  clinic: "+",
  doctors: "+",
  dentist: "d",
  school: "S",
  kindergarten: "k",
  university: "U",
  college: "U",
  library: "L",
  post_office: "@",
  post_box: "@",
  fuel: "F",
  parking: "P",
  toilets: "w",
  place_of_worship: "t",
  police: "!",
  fire_station: "!",
  bus_station: "B",
  charging_station: "E",
  drinking_water: "~",
  fountain: "~",
  recycling: "R",
  cinema: "m",
  theatre: "m",
  bicycle_parking: "b",
  bench: "=",
  waste_basket: "u",
  townhall: "T",
  community_centre: "C",
  vending_machine: "v",
  telephone: "t",
  marketplace: "M",
  veterinary: "v",
  childcare: "k",
  social_facility: "s",
};

const hint = {
  sel: "click an object to select it. drag the map to pan!",
  node: "click the map to add a point. it snaps to what is highlighted!",
  way: "click to add nodes. shift locks 45 degrees, alt disables snap!",
  area: "click to add corners, click the first point or enter to finish!",
  rect: "click two corners, then click to set the width!",
  circle: "click the center, then click the edge!",
  note: "click the map to place a note!",
};

const ROLES =
  "outer inner from via to stop platform stop_entry_only stop_exit_only forward backward main_stream side_stream label admin_centre subarea street house".split(
    " ",
  );
